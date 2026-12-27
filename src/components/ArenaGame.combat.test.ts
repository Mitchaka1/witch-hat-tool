import { describe, expect, it } from "vitest";
import { demoSpells } from "@/data/demoSpells";
import { createPreparedSpell } from "@/lib/grimoireStorage";
import { getScaledSpellStats } from "@/lib/spellEffects";
import {
  advanceFrame, actorCenter, cast, createRuntime, flipPage, selectPage, setPaused,
  type ControlKey, type Runtime,
} from "./arenaCombat";

function page(index: number, quality = 1) {
  return createPreparedSpell(demoSpells[index], quality, { id: String(index), now: 1 });
}

function step(game: Runtime, ms: number, ...keys: ControlKey[]) {
  const controls = new Set(keys);
  if (game.lastTime === null) advanceFrame(game, 0, controls);
  for (let elapsed = 0; elapsed < ms; elapsed += 10) {
    advanceFrame(game, game.lastTime! + 10, controls);
  }
}

describe("duel clock and casts", () => {
  it("keeps the opening cast when reselecting a page or flipping with no alternative", () => {
    const game = createRuntime([page(0)], 3000);
    cast(game);
    flipPage(game, 1);
    flipPage(game, -1);
    selectPage(game, 0);
    step(game, 3000);
    expect(game.pages[0].remainingUses).toBe(3);
    expect(game.projectiles).toHaveLength(1);
  });

  it("cancels a queued cast only when switching to a different page", () => {
    const game = createRuntime([page(0), { ...page(1), remainingUses: 0 }, page(5)], 3000);
    cast(game);
    selectPage(game, 0);
    expect(game.queued).not.toBeNull();
    flipPage(game, 1);
    expect(game.selectedIndex).toBe(2);
    expect(game.queued).toBeNull();
    step(game, 3000);
    expect(game.pages[2].remainingUses).toBe(2);
  });

  it("buffers one opening shot without spending a page or moving early", () => {
    const game = createRuntime([{ ...page(0), remainingUses: 1 }, page(1)], 3000);
    cast(game);
    cast(game);
    step(game, 2990, "right");
    expect(game.player.x).toBe(140);
    expect(game.pages[0].remainingUses).toBe(1);
    expect(game.projectiles).toHaveLength(0);
    step(game, 10);
    expect(game.projectiles).toHaveLength(1);
    expect(game.pages[0].remainingUses).toBe(0);
    expect(game.selectedIndex).toBe(1);
    expect(game.enemyShotReadyAt).toBeGreaterThan(game.now + 1000);
  });

  it("freezes time, attacks and cooldowns during pause, without catching up on resume", () => {
    const game = createRuntime([page(5)]);
    step(game, 100);
    cast(game);
    setPaused(game, true);
    cast(game);
    advanceFrame(game, 40000, new Set(["left"]));
    setPaused(game, false);
    advanceFrame(game, 50000, new Set());
    expect(game.now).toBe(100);
    expect(game.pages[0].remainingUses).toBe(1);
    expect(game.player.x).toBe(140);
    expect(game.speedBuffUntil).toBeGreaterThan(game.now);
  });

  it("uses a decaying knockback impulse independent of AI and player movement", () => {
    const game = createRuntime([page(1)]);
    const control = createRuntime();
    game.enemy.knockbackVx = 900;
    game.player.knockbackVx = -400;
    step(game, 130);
    step(control, 130);
    expect(game.enemy.x).toBeGreaterThan(control.enemy.x + 30);
    expect(game.player.x).toBeLessThan(control.player.x - 20);
    expect(game.enemy.knockbackVx).toBeLessThan(500);
    step(game, 680);
    expect(game.enemy.knockbackVx).toBeLessThan(25);
  });

  it("fires an independent ink flick on cooldown and connects", () => {
    const game = createRuntime([page(0)]);
    game.enemy.x = game.player.x + 130;
    cast(game, true);
    cast(game, true);
    expect(game.projectiles).toHaveLength(1);
    expect(game.projectiles[0].kind).toBe("spark");
    expect(game.pages[0].remainingUses).toBe(4);
    step(game, 420);
    expect(game.enemy.health).toBeLessThan(120);
    cast(game, true);
    expect(game.projectiles).toHaveLength(0);
    step(game, 10);
    cast(game, true);
    expect(game.projectiles).toHaveLength(1);
  });

  it("can finish with the normal cast action even after a support-only loadout runs dry", () => {
    const game = createRuntime([{ ...page(5), remainingUses: 1 }]);
    cast(game);
    for (let i = 0; i < 60 && game.status === "playing"; i++) {
      cast(game);
      step(game, 440);
    }
    expect(game.pages[0].remainingUses).toBe(0);
    expect(game.status).toBe("victory");
    const count = game.projectiles.length;
    cast(game);
    expect(game.projectiles).toHaveLength(count);
  });

  it("respects jump release instead of auto-hopping while held", () => {
    const game = createRuntime();
    step(game, 950, "jump");
    expect(game.player.onGround).toBe(true);
    step(game, 10);
    step(game, 10, "jump");
    expect(game.player.vy).toBeLessThan(0);
  });

  it("gives advance notice and lets a jump avoid a committed melee strike", () => {
    const game = createRuntime();
    game.enemy.x = game.player.x + 60;
    step(game, 700);
    expect(game.windup?.kind).toBe("strike");
    expect(game.player.health).toBe(100);
    step(game, 500, "jump");
    expect(game.player.health).toBe(100);
  });
});

describe("prepared quality", () => {
  it.each([0, 1])("uses the scaled speed and jump at quality %s", (q) => {
    const game = createRuntime([page(5, q)]);
    const stats = getScaledSpellStats(demoSpells[5], q);
    cast(game);
    step(game, 10, "right", "jump");
    expect(game.player.vx).toBe(245 + stats.moveBoost);
    expect(game.player.vy).toBeCloseTo(-490 - stats.jumpBoost + 13.2);
    expect(game.speedBuffUntil).toBeCloseTo(stats.duration * 1000);
  });

  it("applies real watershot knockback", () => {
    const game = createRuntime([page(1)]);
    game.enemy.x = game.player.x + 130;
    cast(game);
    step(game, 120);
    expect(game.enemy.health).toBeLessThan(120);
    expect(game.enemy.knockbackVx).toBeGreaterThan(100);
  });

  it("does not detonate a large pyreball at its caster's feet", () => {
    const game = createRuntime([page(7)]);
    cast(game, false, actorCenter(game.enemy));
    step(game, 300);
    expect(game.projectiles[0]?.kind).toBe("pyreball");
    step(game, 1500);
    expect(game.enemy.health).toBeLessThan(120);
  });

  it("lifts the caster on a platform and binds the rival in a sand cage", () => {
    const game = createRuntime([page(2), page(4)]);
    cast(game);
    game.selectedIndex = 1;
    const start = game.enemy.x;
    cast(game);
    step(game, 500);
    expect(game.player.y).toBeLessThan(350);
    expect(game.enemy.x).toBe(start);
    expect(game.enemy.health).toBeLessThan(120);
  });
});
