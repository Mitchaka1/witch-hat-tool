import { expect, test, type Page } from "@playwright/test";
import { library } from "../../src/lib/symbolLibrary";
import { sketches, smallFire, wobble } from "./workshopStrokes";

const drawable = library.filter(item => item.asset && item.id !== "region");

async function draw(page: Page, strokes: number[][]) {
  // Dispatch through the actual canvas input path, including smoothing and pen lifts.
  await page.getByLabel("Drawing canvas").evaluate(async (canvas, paths) => {
    const rect = canvas.getBoundingClientRect();
    for (const path of paths) {
      for (let i = 0; i <= path.length; i += 2) {
        const k = Math.min(i, path.length - 2);
        const type = i === 0 ? "pointerdown" : i === path.length ? "pointerup" : "pointermove";
        canvas.dispatchEvent(new PointerEvent(type, {
          pointerId: 1, isPrimary: true, bubbles: true, pointerType: "mouse",
          clientX: rect.x + path[k] * rect.width / 512,
          clientY: rect.y + path[k + 1] * rect.height / 512,
        }));
      }
      await Promise.resolve();
    }
  }, strokes);
}

function matches(page: Page) {
  return page.getByRole("complementary", { name: "Workshop reference" })
    .getByRole("button").filter({ hasText: /%/ });
}

function onPage(sketch: number[][], variant: boolean) {
  const angle = variant ? 37 * Math.PI / 180 : 0;
  const scale = variant ? 1.65 : 3.8;
  return sketch.map((path, i) => path.map((v, k) => {
    const orthogonal = k % 2 ? path[k - 1] - 50 : 50 - path[k + 1];
    const jitter = variant ? 1.3 * Math.sin(17 * k + 7 * i) : 0;
    return 256 + scale * ((v - 50) * Math.cos(angle) + orthogonal * Math.sin(angle) + jitter);
  }));
}

test.beforeEach(async ({ page }) => {
  await page.goto("/draw?symbol=sigil-fire");
  await expect(page.getByRole("button", { name: "Practice Fire sigil" })).toBeVisible();
  await page.mouse.move(10, 10);
});

for (const variant of [false, true]) {
  test("live suggestions across the drawable library: " + (variant ? "small, rotated and uneven" : "upright"),
    async ({ page }) => {
      test.setTimeout(120_000);
      // Keep one unrelated guide hidden so loops stay part of the drawing.
      await page.getByRole("button", { name: "Hide guide" }).click();
      const choices = matches(page);
      const misses: string[] = [];
      for (const entry of drawable) {
        const sketch = sketches[entry.id];
        expect(sketch, entry.key).toBeDefined();
        await draw(page, onPage(sketch, variant));
        await choices.first().waitFor();
        const results = await choices.evaluateAll(buttons =>
          buttons.map(button => button.querySelector("strong")?.textContent + ":" + button.querySelector("small")?.textContent));
        const tied = entry.id === "repetition";
        if (!results.slice(0, tied ? 2 : 1).some(text => text.startsWith(entry.name + ":" + entry.kind))) {
          misses.push(entry.key + ": " + results.slice(0, 3).join(", "));
        }
        if (tied) {
          await expect(page.getByText(/Same drawing, two meanings/)).toBeVisible();
          await expect(choices.nth(1).locator("b")).toHaveText(await choices.first().locator("b").textContent() ?? "");
        }
        await page.getByRole("button", { name: "Clear canvas" }).click();
      }
      expect(misses).toEqual([]);
    });
}

test("recognizes the small off-center Fire sketch without a guide", async ({ page }) => {
  await page.getByRole("button", { name: "End practice" }).click();
  await draw(page, smallFire.map(path => path.map((v, i) => 256 + (v - (i % 2 ? 510 : 741)) * 512 / 620)));
  await expect(matches(page).first().locator("strong")).toHaveText("Fire");
  await page.getByRole("button", { name: "Signs", exact: true }).click();
  await expect(matches(page).first().locator("small")).toHaveText(/^sign /);
  await page.getByRole("button", { name: "Sigils", exact: true }).click();
  await expect(matches(page).first().locator("strong")).toHaveText("Fire");
  await matches(page).first().click();
  await expect(page.getByRole("status")).toContainText("Snapped to Fire");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(matches(page).first().locator("strong")).toHaveText("Fire");
});

test("a narrow diamond stays a diamond under a different guide", async ({ page }) => {
  await draw(page, [[256, 190, 289, 256, 256, 320, 222, 256, 256, 190]]);
  await expect(matches(page).first().locator("strong")).toHaveText("Diamond");
});

test("shaky lines recover their corners without overriding curved signs", async ({ page }) => {
  await page.getByRole("button", { name: "Hide guide" }).click();
  const cases = [
    ["levitation", 0], ["strengthen", 2], ["enlarge", 0], ["convergence", 1],
    ["collection", 2], ["water", 1], ["wind", 0], ["sign_of_wind", 2],
  ] as const;
  for (const [id, trial] of cases) {
    const entry = drawable.find(item => item.id === id)!;
    await draw(page, wobble(sketches[id], trial));
    await expect(matches(page).first().locator("strong"), entry.key).toHaveText(entry.name);
    await page.getByRole("button", { name: "Clear canvas" }).click();
  }
});
