import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

async function mark(page: Page, degrees: number) {
  const field = page.getByLabel("Drawing canvas");
  await field.scrollIntoViewIfNeeded();
  const box = (await field.boundingBox())!;
  for (let i = 0; i <= 48; i++) {
    const angle = degrees / 180 * Math.PI * i / 48;
    await page.mouse.move(
      box.x + box.width * (0.5 + 0.34 * Math.cos(angle)),
      box.y + box.height * (0.5 + 0.34 * Math.sin(angle)),
    );
    if (!i) await page.mouse.down();
  }
  await page.mouse.up();
}

test("Workshop recovers a sketch and saves a named card and real transparent ink", async ({ page }) => {
  await page.goto("/draw");
  const open = page.getByRole("button", { name: "Export spell" });
  await expect(open).toBeDisabled();
  await expect(page.getByRole("button", { name: "Practice Fire sigil" })).toBeVisible();
  await mark(page, 350);
  await expect(page.getByText(/Almost a ring/).first()).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await mark(page, 360);
  await expect(open).toBeEnabled();
  await page.reload();
  await page.getByRole("button", { name: "Restore draft" }).click();
  await open.click();
  const modal = page.getByRole("dialog", { name: "Export your spell" });
  await modal.getByLabel("Spell name").fill("Moon / well");
  const save = modal.getByRole("link", { name: /Download PNG/ });
  async function image(filename: string) {
    await expect(save).toHaveAttribute("download", filename);
    const waiting = page.waitForEvent("download");
    await save.click();
    const file = await waiting;
    expect(file.suggestedFilename()).toBe(filename);
    return sharp(await file.path());
  }
  const card = await image("spell-forge-moon-well.png");
  expect(await card.metadata()).toMatchObject({ width: 1200, height: 1440, format: "png" });
  expect((await card.stats()).isOpaque).toBe(true);
  await modal.getByRole("radio", { name: "Transparent ink" }).check();
  const ink = await image("spell-forge-moon-well-ink.png");
  const alpha = (await ink.stats()).channels[3];
  expect(alpha.min).toBe(0);
  expect(alpha.max).toBeGreaterThan(200);
  expect(alpha.mean).toBeLessThan(80);
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect(open).toBeEnabled();
});

test("practice stays accessible while matching and never becomes part of the spell", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/draw");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const json = button("Spell data (JSON)");
  await expect(json).toBeInViewport();
  await expect(button("Practice")).toBeInViewport();
  await expect(button("Practice")).toHaveAttribute("aria-pressed", "true");
  await button("Browse all 57 guides").click();
  await page.getByRole("searchbox", { name: "Search guides" }).fill("Repetition");
  await expect(button("Practice Repetition sign")).toBeVisible();
  await button("Practice Repetition sigil").click();
  await expect(page.getByAltText("Trace Repetition")).toBeInViewport();
  await expect(button("Clear canvas")).toBeDisabled();
  await mark(page, 360);
  await expect(button("Matches")).toHaveAttribute("aria-pressed", "true");
  await expect(button("Practice Repetition sign")).toHaveCount(0);
  await button("Practice").click();
  await expect(button("Practice Fire sigil")).toBeInViewport();
  await button("End practice").click();
  await json.click();
  const dialog = page.getByRole("dialog", { name: "Spell data" });
  const data = JSON.parse(await dialog.locator("pre").innerText());
  expect(data.spells).toHaveLength(0);
  expect(data.looseSymbols).toMatchObject([{ role: "freehand", reference: null }]);
  await expect(dialog.getByRole("button", { name: "Download JSON" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test("read, copy and download spell data without spoilers by default", async ({ page }) => {
  await page.addInitScript(() => {
    let copied = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => { copied = text; },
        readText: async () => copied,
      },
    });
  });
  await page.goto("/draw");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Spell data (JSON)").click();
  const dialog = page.getByRole("dialog", { name: "Spell data" });
  await expect(dialog.getByText(/Draw a symbol or circle/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await mark(page, 360);
  await button("Symbols").click();
  await button("Insert Fire sigil").click();
  await button("Spell JSON").click();
  const pre = dialog.locator("pre");
  const text = await pre.innerText();
  const ref = JSON.parse(text).spells[0].contents.symbols[0].reference;
  expect(ref.id).toBe("fire");
  expect(ref.description).toBeUndefined();
  expect(text).not.toContain("spellsUsing");
  await button("Copy JSON").click();
  await expect(dialog.getByRole("status")).toHaveText("Copied JSON.");
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))).toEqual(JSON.parse(text));
  await dialog.getByRole("checkbox").check();
  const withLore = await pre.innerText();
  expect(JSON.parse(withLore).spells[0].contents.symbols[0].reference.description).toBeTruthy();
  const waiting = page.waitForEvent("download");
  await button("Download JSON").click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("spell-data.json");
  expect(await readFile(await download.path(), "utf8")).toBe(withLore);
  await button("Grammar").click();
  await expect(pre).toContainText("Fire");
  await button("Close spell data").click();
  await expect(button("Copy")).toBeEnabled();
});

test("a shared symbol opens safely and Back returns to filtered results", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox");
  await search.fill("Vision");
  await page.getByRole("button", { name: "Study Vision sign" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/mirror mantle/).first()).toBeHidden();
  await expect(page).toHaveURL(/symbol=sign-vision/);
  const address = page.url();
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(search).toHaveValue("Vision");
  await page.goto(address);
  await expect(dialog.getByRole("heading", { name: "Vision", exact: true })).toBeVisible();
  await dialog.getByText(/Lore .*examples/).click();
  await expect(dialog.getByText(/mirror mantle/).first()).toBeVisible();
  await dialog.getByRole("button", { name: "Close details" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
});

test("a keyboard player can resume, bind and cast with no trace input", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/study?spell=watershot");
  const button = (name: RegExp) => page.getByRole("button", { name });
  await expect(button(/^Place sigil/)).toBeInViewport({ ratio: 1 });
  await button(/Assist: place Water/).press("Enter");
  await expect(button(/Assist: place Column/)).toBeVisible();
  await page.reload();
  await button(/Resume lesson/).press("Enter");
  await button(/Assist: place Column/).press("Enter");
  await button(/Assist: close ring/).press("Enter");
  await expect(button(/Bind to grimoire/)).toBeEnabled();
  await button(/Export spell/).press("Enter");
  const modal = page.getByRole("dialog", { name: "Export your spell" });
  await expect(modal.getByLabel("Spell name")).toHaveValue("Watershot Seal");
  await modal.getByLabel("Transparent ink").check();
  await expect(modal.getByRole("link", { name: "Download PNG" }))
    .toHaveAttribute("download", "spell-forge-watershot-seal-ink.png");
  // The traced Water sigil must survive SVG serialization, not just its frame.
  const center = await modal.locator("canvas").evaluate((canvas) =>
    canvas instanceof HTMLCanvasElement && canvas.getContext("2d")!.getImageData(860, 860, 328, 328)
      .data.some((value, i) => i % 4 === 3 && value > 150));
  expect(center).toBe(true);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => localStorage.getItem("ink-grimoire-arena:prepared-spells:v1"))).toBeNull();
  await button(/Bind to grimoire/).press("Enter");
  await page.getByRole("link", { name: "Open grimoire" }).press("Enter");
  await expect(page.getByText("1 page", { exact: true })).toBeVisible();
  await expect(page.getByText("90 ink left", { exact: true })).toBeVisible();
  await button(/Enter the arena/).press("Enter");
  const water = button(/Select Watershot Seal/);
  await expect(water).toContainText("4 uses");
  await page.keyboard.press("f");
  await page.keyboard.press("e");
  await expect(water).toContainText("3 uses");
});

test("two pages, controls and health fit on a landscape phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/prepare");
  const picker = page.getByRole("combobox", { name: "Choose a spell" });
  await expect(picker.locator("option")).toHaveCount(8);
  for (const id of ["sylph_shoes", "light_beam"]) {
    await picker.selectOption(id);
    await page.getByRole("button", { name: /Assist ring/ }).click();
    await page.getByRole("button", { name: "Bind to grimoire" }).click();
    if (id === "sylph_shoes") await expect(page.getByText(/Support spells only/)).toBeVisible();
  }
  await expect(page.getByText(/Support spells only/)).toHaveCount(0);
  await page.getByRole("button", { name: "Enter the arena" }).click();
  await expect(page.getByRole("heading", { name: "Ink Grimoire Arena" })).toBeVisible();
  for (const [width, height] of [[844, 390], [640, 360]]) {
    await page.setViewportSize({ width, height });
    for (const name of ["Previous grimoire page", "Next grimoire page", "Jump", "Cast"]) {
      await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByRole("meter").first()).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});
