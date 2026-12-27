// Run against a local build: node tests/record-gifs.mjs [base URL] [optional clip names...]
// Requires Playwright Chromium and ffmpeg. No changes to the production site.
import { chromium, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";

const baseURL = process.argv[2] ?? "http://localhost:3000";
const output = "test-results/gif-review";
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const clips = process.argv.slice(3);

async function capture(name, viewport, route, test) {
  if (clips.length && !clips.includes(name)) return;
  const page = await browser.newPage({ baseURL, viewport });
  page.setDefaultTimeout(45000);
  const folder = await mkdtemp(join(output, name + "-"));
  let count = 0;
  // Hold key results longer, regardless of how long a slow test machine takes.
  async function shot(hold = 1) {
    const frame = await page.screenshot({ animations: "disabled" });
    for (let i = 0; i < hold; i++) await writeFile(join(folder, count++ + ".png"), frame);
  }

  async function stroke(points) {
    const box = await page.locator("canvas:visible").first().boundingBox();
    for (const [index, [x, y]] of points.entries()) {
      await page.mouse.move(box.x + x * box.width, box.y + y * box.height);
      if (!index) await page.mouse.down();
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done())));
      await shot();
    }
    await page.mouse.up();
  }

  await page.goto(route);
  await page.evaluate(() => document.fonts.ready);
  const cursor = await page.evaluateHandle(() => {
    const cursor = document.createElement("div");
    cursor.style.cssText = "position:fixed;z-index:9999;width:13px;height:13px;pointer-events:none;border:2px solid #fff;border-radius:50%;background:#673586;box-shadow:0 0 0 2px #ae865588;transform:translate(-50%,-50%);left:-30px";
    document.body.append(cursor);
    document.addEventListener("pointermove", (event) => {
      cursor.style.left = event.clientX + "px";
      cursor.style.top = event.clientY + "px";
    });
    return cursor;
  });
  await test({ page, shot, stroke });
  await cursor.evaluate(node => node.remove());
  await shot(17);
  await page.close();

  const result = spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-framerate", "10",
    "-i", join(folder, "%d.png"), "-filter_complex",
    "split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle",
    "-loop", "0", join(output, name + ".gif")], { stdio: "inherit" });
  if (result.status !== 0) throw result.error ?? Error("GIF encoding failed");
  console.log(name, count, "frames");
}

function line([x, y], [a, b], steps) {
  return Array.from({ length: steps + 1 }, (_, i) => [x + (a - x) * i / steps, y + (b - y) * i / steps]);
}

try {
  await capture("journal", { width: 1160, height: 900 }, "/journal", async ({ page, shot }) => {
    await expect(page.getByText("Find the missing sigil")).toBeVisible();
    await shot(15);
    const note = page.getByText("Why one line changes a spell");
    await note.hover();
    await shot(5);
    await note.click();
    await shot(23);
    const guess = page.getByRole("button", { name: "Water", exact: true });
    await guess.hover();
    await shot(6);
    await guess.click();
    await expect(page.getByRole("status")).toContainText("Correct!");
    await shot(16);
    await page.getByRole("link", { name: "Draw Watershot Seal" }).click();
    await expect(page.getByText(/Follow the gold ink/)).toBeVisible();
  });

  await capture("watershot", { width: 390, height: 812 }, "/study", async ({ page, stroke, shot }) => {
    const ready = page.getByText(/Follow the gold ink/);
    await expect(ready).toBeVisible();
    await shot(9);
    const drop = [[.33,.37],[.315,.42],[.29,.51],[.28,.59],[.29,.62],[.33,.635],[.36,.625],[.38,.60],[.38,.56],[.36,.47],[.33,.37]];
    await stroke(drop);
    await stroke(drop.map(([x, y]) => [1 - x, 1 - y]));
    await stroke([[.54,.227],[.49,.24],[.46,.29],[.45,.36],[.47,.425],[.5,.5],[.54,.585],[.55,.65],[.54,.715],[.51,.76],[.46,.772]]);
    for (const name of ["Place sigil", "Place sign"]) {
      const button = page.getByRole("button", { name, exact: true });
      await button.hover();
      await shot(9);
      await button.click();
      if (name === "Place sigil") {
        await expect(ready).toBeVisible();
        await shot(6);
        await stroke(line([.5,.22],[.5,.76],7));
        await stroke(line([.25,.75],[.75,.75],7));
      }
    }
    await expect(page.getByLabel(/Trace the outer ring/)).toBeVisible();
    await shot(6);
    const ring = Array.from({ length: 33 }, (_, i) => {
      const t = Math.PI * i / 16;
      return [.5 + .419 * Math.cos(t), .5 + .419 * Math.sin(t)];
    });
    await stroke(ring.slice(0, 26));
    await expect(page.getByText(/Redraw the whole ring/i)).toBeVisible();
    await shot(15);
    await stroke(ring);
    const bind = page.getByRole("button", { name: /Bind to grimoire/ });
    await page.mouse.click(185, 355);
    await expect(bind).toBeEnabled();
    await shot(7);
    await page.getByRole("button", { name: "Export spell" }).click();
    await expect(page.getByRole("link", { name: "Download PNG" }))
      .toHaveAttribute("download", "spell-forge-watershot-seal.png", { timeout: 15000 });
    await shot(21);
    await page.keyboard.press("Escape");
    await bind.hover();
    await shot(10);
    await bind.click();
    await expect(page.getByText("Page bound!")).toBeVisible();
  });

  await capture("fire", { width: 1120, height: 694 }, "/draw?symbol=sigil-fire", async ({ page, stroke, shot }) => {
    await expect(page.getByRole("button", { name: "Practice Fire sigil" })).toBeVisible({ timeout: 15000 });
    await shot(10);
    const top = [.5,.26], left = [.26,.68], right = [.74,.68];
    await stroke([...line(top,left,9), ...line(left,right,9), ...line(right,top,9)]);
    for (const [start,end] of [[[.28,.41],[.39,.47]],[[.62,.47],[.72,.41]],[[.5,.68],[.5,.81]]]) {
      await stroke(line(start, end, 4));
    }
    const first = page.getByRole("complementary", { name: "Workshop reference" })
      .getByRole("button").filter({ hasText: /%/ }).first();
    await expect(first).toContainText(/Fire.*sigil.*· 0°/, { timeout: 15000 });
    console.log(await first.innerText());
    await first.hover();
    await shot(18);
    await first.click();
    await expect(page.getByRole("button", { name: "Copy", exact: true })).toBeEnabled();
    await page.waitForTimeout(300);
    await shot(9);
    await page.getByRole("button", { name: "Export spell" }).click();
    const dialog = page.getByRole("dialog", { name: "Export your spell" });
    await dialog.getByLabel("Spell name").fill("Emberlight");
    const download = dialog.getByRole("link", { name: "Download PNG" });
    await expect(download).toHaveAttribute("download", /emberlight\.png$/, { timeout: 15000 });
    await shot(25);
    await dialog.getByLabel("Transparent ink").check();
    await expect(download).toHaveAttribute("download", /-ink\.png$/);
    await shot(16);
    await dialog.getByLabel("Parchment card").check();
    await expect(download).toHaveAttribute("download", /emberlight\.png$/);
    await download.hover();
    const waiting = page.waitForEvent("download");
    await download.click();
    await (await waiting).saveAs(join(output, "emberlight.png"));
  });

  await capture("duel", { width: 844, height: 390 }, "/prepare", async ({ page, shot }) => {
    const button = (name) => page.getByRole("button", { name, exact: true });
    for (const id of ["flame_shot", "light_beam"]) {
      await page.getByRole("combobox", { name: "Choose a spell" }).selectOption(id);
      await page.getByRole("button", { name: /Assist ring/ }).click();
      await button("Bind to grimoire").click();
    }
    await button("Enter the arena").click();
    const next = button("Next grimoire page");
    await expect(next).toBeInViewport({ ratio: 1 });
    await next.hover();
    await shot(8);
    await next.click();
    await shot(7);
    const cast = button("Cast");
    await cast.hover();
    await cast.click();
    for (let i = 0; i < 26; i++) {
      await shot(2);
      await page.waitForTimeout(75);
      if (await page.getByRole("meter").last().getAttribute("aria-valuenow") !== "120") break;
    }
    await button("Previous grimoire page").click();
    await cast.hover();
    await cast.click();
    for (let i = 0; i < 7; i++) await shot(2);
  });
} finally {
  await browser.close();
}
