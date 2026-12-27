import { expect, test } from "@playwright/test";
import { demoSpells } from "../../src/data/demoSpells";
import { createPreparedSpell } from "../../src/lib/grimoireStorage";

test("loads a prepared page and uses it in the arena", async ({ page }) => {
  const preparedPage = createPreparedSpell(demoSpells[0], 0.9, {
    id: "e2e-flame",
    now: 1,
  });

  await page.addInitScript((prepared) => {
    window.localStorage.setItem(
      "ink-grimoire-arena:prepared-spells:v1",
      JSON.stringify([prepared]),
    );
  }, preparedPage);
  await page.goto("/prepare");

  await expect(
    page.getByRole("heading", { name: "Prepare your spellbook" }),
  ).toBeVisible();
  await expect(page.getByText("1 page", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Enter the arena" }).click();
  await expect(page).toHaveURL(/\/arena$/);
  await expect(
    page.getByRole("heading", { name: "Ink Grimoire Arena" }),
  ).toBeVisible();

  const stage = page.getByLabel("Ink Grimoire Arena combat stage");
  await stage.click();
  await expect(
    page.getByRole("group", { name: "Grimoire pages" }).getByText(/3 uses/),
  ).toBeVisible();

  await page.getByRole("button", { name: "Restart" }).click();
  await expect(
    page.getByRole("group", { name: "Grimoire pages" }).getByText(/4 uses/),
  ).toBeVisible();
});

test("automatically advances when the selected page is spent", async ({
  page,
}) => {
  const flame = {
    ...createPreparedSpell(demoSpells[0], 0.9, {
      id: "e2e-flame-last-use",
      now: 1,
    }),
    remainingUses: 1,
  };
  const water = createPreparedSpell(demoSpells[1], 0.85, {
    id: "e2e-water",
    now: 2,
  });

  await page.addInitScript(
    (prepared) => {
      window.localStorage.setItem(
        "ink-grimoire-arena:prepared-spells:v1",
        JSON.stringify(prepared),
      );
    },
    [flame, water],
  );
  await page.goto("/arena");

  const stage = page.getByLabel("Ink Grimoire Arena combat stage");
  await stage.click();

  await expect(
    page.getByRole("button", { name: "Select Flame Shot Seal" }),
  ).toContainText("Spent");
  await expect(
    page.getByRole("button", { name: "Select Watershot Seal" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("keeps touch movement controls visible with the arena", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const prepared = createPreparedSpell(demoSpells[0], 0.9, {
    id: "e2e-mobile-flame",
    now: 1,
  });

  await page.addInitScript((pageData) => {
    window.localStorage.setItem(
      "ink-grimoire-arena:prepared-spells:v1",
      JSON.stringify([pageData]),
    );
  }, prepared);
  await page.goto("/arena");

  await expect(page.getByRole("button", { name: "Left" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Jump" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Right" })).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Cast", exact: true }),
  ).toBeInViewport();
});

test("trace a library spell, fight, pause and return to the saved book", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Study Water sigil" }).click();
  await page.getByRole("link", { name: "Prepare Watershot Seal" }).click();
  const canvas = page.getByLabel("Trace the outer ring for Watershot Seal");
  await expect(canvas).toBeVisible();
  const bind = page.getByRole("button", { name: "Bind to grimoire" });
  await canvas.click();
  await expect(bind).toBeDisabled();
  const box = (await canvas.boundingBox())!;
  for (let step = 0; step <= 64; step++) {
    const angle = step * Math.PI / 32;
    await page.mouse.move(
      box.x + box.width * (0.5 + 0.42 * Math.cos(angle)),
      box.y + box.height * (0.5 + 0.42 * Math.sin(angle)),
    );
    if (!step) await page.mouse.down();
  }
  await page.mouse.up();
  await bind.click();
  await page.getByRole("button", { name: "Enter the arena" }).click();
  const water = page.getByRole("button", { name: "Select Watershot Seal" });
  await expect(water).toContainText("4 uses");
  await page.keyboard.press("f");
  await expect(water).toContainText("3 uses");
  await page.keyboard.press("p");
  await expect(page.getByRole("heading", { name: "Duel paused" })).toBeVisible();
  await page.getByRole("link", { name: "Reprepare", exact: true }).first().click();
  await expect(page.getByText("1 page", { exact: true })).toBeVisible();
});
