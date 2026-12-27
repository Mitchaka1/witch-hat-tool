"use client";

import Link from "next/link";
import {
  ArrowLeft, ArrowRight, ArrowUp, BookOpen, ChevronLeft, ChevronRight,
  Crosshair, Droplet, Feather, Pause, Play, RotateCcw, Swords, Wind,
} from "lucide-react";
import {
  type MouseEvent, type PointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState,
} from "react";
import { demoSpellById } from "@/data/demoSpells";
import { loadGrimoire } from "@/lib/grimoireStorage";
import { qualityLabel } from "@/lib/circleQuality";
import GrimoireBar from "./GrimoireBar";
import {
  advanceFrame, cast, COUNTDOWN, createRuntime, flipPage, selectPage,
  setPaused, STAGE_HEIGHT, STAGE_WIDTH, type ControlKey, type Runtime,
} from "./arenaCombat";
import { drawRuntime } from "./arenaArt";
import styles from "./ArenaGame.module.css";

const movement = new Map<string, ControlKey>([
  ["a", "left"], ["arrowleft", "left"], ["d", "right"], ["arrowright", "right"],
  ["w", "jump"], ["arrowup", "jump"], [" ", "jump"],
]);

function readHud(game: Runtime) {
  return {
    pages: game.pages,
    selected: game.selectedIndex,
    health: Math.ceil(game.player.health),
    rival: Math.ceil(game.enemy.health),
    status: game.status,
    paused: game.paused,
    queued: !!game.queued,
    countdown: Math.max(0, Math.ceil((game.battleStartsAt - game.now) / 1000)),
    buff: Math.max(0, Math.ceil((game.speedBuffUntil - game.now) / 1000)),
    cooldown: game.now < game.playerBasicReadyAt,
    warning: game.windup?.kind,
    message: game.now < game.messageUntil ? game.message : "",
  };
}

function aimAt(event: MouseEvent<HTMLCanvasElement>) {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * STAGE_WIDTH,
    y: ((event.clientY - bounds.top) / bounds.height) * STAGE_HEIGHT,
  };
}

export default function ArenaGame() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const runtime = useRef<Runtime | null>(null);
  // Track the source, not just the direction: one finger lifting must not
  // release another finger or a held keyboard key.
  const held = useRef(new Map<string, ControlKey | "flick">());
  const jumpTap = useRef(false);
  const [hud, setHud] = useState<ReturnType<typeof readHud> | null>(null);
  const ready = !!hud?.pages.length;

  const sync = useCallback((game: Runtime) => {
    setHud(readHud(game));
  }, []);

  const resetInput = useCallback(() => {
    held.current.clear();
    jumpTap.current = false;
  }, []);

  const restart = () => {
    const game = runtime.current;
    if (!game) return;
    resetInput();
    const fresh = createRuntime(game.pages.map((page) => ({
      ...page,
      remainingUses: demoSpellById.get(page.spellId)?.battleUses ?? page.remainingUses,
    })), COUNTDOWN);
    runtime.current = fresh;
    sync(fresh);
    canvas.current?.focus({ preventScroll: true });
  };

  const pause = useCallback((value: boolean) => {
    const game = runtime.current;
    if (!game) return;
    resetInput();
    setPaused(game, value);
    sync(game);
    if (!value) canvas.current?.focus({ preventScroll: true });
  }, [resetInput, sync]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      let pages: Runtime["pages"];
      try {
        pages = loadGrimoire();
      } catch {
        pages = [];
      }
      const game = createRuntime(pages, COUNTDOWN);
      runtime.current = game;
      sync(game);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [sync]);

  useEffect(() => {
    const surface = canvas.current;
    if (!ready || !surface) return;
    const context = surface.getContext("2d");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const resize = () => {
      const width = surface.getBoundingClientRect().width;
      if (!width) return;
      // Keep fine ink lines smooth and the backing bitmap exactly 16:9.
      const density = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
      const units = Math.max(1, Math.floor(Math.min(width * density, STAGE_WIDTH * 2) / 16));
      if (surface.width === units * 16 && surface.height === units * 9) return;
      surface.width = units * 16;
      surface.height = units * 9;
      // Resizing clears even a paused or finished duel.
      if (context) drawRuntime(context, runtime.current!, reduced.matches);
    };
    resize();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    if (observer) observer.observe(surface);
    else window.addEventListener("resize", resize);

    let frame: number;
    let lastHud = 0;
    let lastDrawn: Runtime | undefined;
    const tick = (timestamp: number) => {
      const game = runtime.current!;
      if (!game.paused && (game.status === "playing" || game !== lastDrawn)) {
        const controls = new Set<ControlKey>();
        let flick = false;
        for (const key of held.current.values()) {
          if (key === "flick") flick = true;
          else controls.add(key);
        }
        if (jumpTap.current) controls.add("jump");
        advanceFrame(game, timestamp, controls);
        if (game.battleStarted) {
          jumpTap.current = false;
          if (flick) cast(game, true, game.aim ?? undefined);
        }
        if (context) drawRuntime(context, game, reduced.matches);
        lastDrawn = game;
        if (timestamp - lastHud >= 65 || game.status !== "playing") {
          const next = readHud(game);
          setHud((prev) => {
            const keys = Object.keys(next) as (keyof typeof next)[];
            return prev && keys.every((key) => prev[key] === next[key]) ? prev : next;
          });
          lastHud = timestamp;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [ready]);

  // The opening cast can arrive as soon as the deck is painted.
  useLayoutEffect(() => {
    if (!ready) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing || event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLElement && (
        target.isContentEditable || target.matches("input, select, textarea") ||
        (event.key === " " && target.closest("button, a"))
      )) return;

      const key = event.key.toLowerCase();
      const game = runtime.current!;
      if (game.status !== "playing") return;
      if (key === "p" || key === "escape") {
        event.preventDefault();
        if (!event.repeat) pause(!game.paused);
        return;
      }
      if (game.paused) return;
      const direction = movement.get(key);
      if (!direction && !["q", "e", "f", "g"].includes(key)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (direction) {
        held.current.set(key, direction);
        if (direction === "jump") jumpTap.current = true;
      } else if (key === "q" || key === "e") {
        flipPage(game, key === "q" ? -1 : 1);
      } else if (key === "g") {
        held.current.set(key, "flick");
        cast(game, true, game.aim ?? undefined);
      } else {
        // F is the Cast button shortcut, even while the pointer is over the stage.
        cast(game);
      }
      sync(game);
    };
    const onKeyUp = (event: KeyboardEvent) => held.current.delete(event.key.toLowerCase());
    const lostFocus = () => pause(true);
    const onVisibility = () => {
      if (document.hidden) lostFocus();
    };
    window.addEventListener("blur", lostFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("blur", lostFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [pause, ready, sync]);

  if (!hud || !ready) {
    return (
      <main className={styles.empty}>
        {hud ? (
          <section>
            <BookOpen size={36} aria-hidden="true" />
            <h1>Your grimoire is empty</h1>
            <p>Bind a spell to your book before challenging the Rival Scribe.</p>
            <Link href="/prepare" className={styles.primary}>Prepare spells</Link>
          </section>
        ) : <p>Opening the grimoire...</p>}
      </main>
    );
  }

  const { selected, pages, paused, status } = hud;
  const page = pages[selected];
  const spell = demoSpellById.get(page.spellId);
  const spent = page.remainingUses <= 0;
  const selfCast = page.spellId === "sylph_shoes";
  const finished = status !== "playing";
  const blocked = paused || finished;
  const turn = (direction: number) => {
    const game = runtime.current!;
    flipPage(game, direction);
    sync(game);
  };
  const fire = (basic: boolean, event?: MouseEvent<HTMLCanvasElement>) => {
    const game = runtime.current!;
    cast(game, basic, event ? aimAt(event) : undefined);
    sync(game);
  };
  const release = (event: PointerEvent) => {
    held.current.delete("pointer" + event.pointerId);
  };
  const press = (event: PointerEvent<HTMLButtonElement>, control: ControlKey | "flick") => {
    if (event.button !== 0 || blocked) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current.set("pointer" + event.pointerId, control);
    if (control === "jump") jumpTap.current = true;
    if (control === "flick") fire(true);
  };

  const hint = hud.warning === "strike" ? "Strike incoming · Jump!"
    : hud.warning === "shot" ? "Ink bolt · Dodge!"
    : hud.message || (spent ? "Page spent · Cast to flick ink" : "");
  return (
    <main className={styles.arena}>
      <div className={styles.table}>
        <header className={styles.header}>
          <Link href="/prepare" aria-label="Reprepare" title="Reprepare spells">
            <BookOpen size={18} /> <span>Reprepare</span>
          </Link>
          <h1>Ink Grimoire Arena</h1>
          <div>
            <button type="button" onClick={() => pause(!paused)} disabled={finished}
              title={paused ? "Resume (P)" : "Pause (P)"} aria-label={paused ? "Resume duel" : "Pause"}>
              {paused ? <Play size={17} /> : <Pause size={17} />}
            </button>
            <button type="button" onClick={restart} title="Restart" aria-label="Restart">
              <RotateCcw size={17} /> <span>Restart</span>
            </button>
          </div>
        </header>

        <section className={styles.frame} aria-label="Duel">
          <div className={styles.health}>
            <Health name="Inkweaver" value={hud.health} maximum={100} />
            <Health name="Rival Scribe" value={hud.rival} maximum={120} />
          </div>
          <div className={styles.stage}>
            <canvas
              ref={canvas}
              tabIndex={-1}
              width={STAGE_WIDTH}
              height={STAGE_HEIGHT}
              aria-label="Ink Grimoire Arena combat stage"
              aria-describedby="duel-controls"
              onPointerMove={(event) => {
                if (!blocked && event.pointerType === "mouse") runtime.current!.aim = aimAt(event);
              }}
              onPointerLeave={() => { runtime.current!.aim = null; }}
              onClick={(event) => fire(false, event)}
              onContextMenu={(event) => {
                event.preventDefault();
                if ((event.nativeEvent as globalThis.PointerEvent).pointerType !== "touch") fire(true, event);
              }}
            />
            {!blocked && (
              <div className={styles.feedback} role="status">
                {hud.countdown > 0 ? (
                  <span className={styles.count}>
                    {hud.queued ? "Cast queued" : "Ready your grimoire"}
                    <b>{hud.countdown}</b>
                  </span>
                ) : hint ? <span data-warning={!!hud.warning}>{hint}</span> : null}
                {hud.buff > 0 && <span><Wind size={15} /> {hud.buff}s</span>}
              </div>
            )}
            {blocked && (
              <div className={styles.overlay}>
                <Swords size={28} aria-hidden="true" />
                <h2 aria-live="polite">{paused ? "Duel paused" : status === "victory" ? "Victory" : "Defeat"}</h2>
                <div>
                  <button type="button" className={styles.primary}
                    onClick={paused ? () => pause(false) : restart}>
                    {paused ? "Resume" : "Duel again"}
                  </button>
                  <Link href="/prepare">Reprepare</Link>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className={styles.deck} aria-label="Spell controls" onMouseDown={(event) => {
          // Mouse selection should leave Space available for the next jump.
          if (event.button === 0) event.preventDefault();
        }}>
          <div className={styles.actions} onPointerUp={release} onPointerCancel={release}
            onLostPointerCapture={release} onContextMenu={(event) => event.preventDefault()}>
            <div className={styles.movement}>
              {(["left", "jump", "right"] as const).map((control) => (
                <button key={control} type="button" disabled={blocked}
                  aria-label={control[0].toUpperCase() + control.slice(1)}
                  onPointerDown={(event) => press(event, control)}
                  onKeyDown={(event) => {
                    const key = event.key.toLowerCase();
                    if (event.repeat || (key !== " " && key !== "enter")) return;
                    held.current.set(key, control);
                    if (control === "jump") jumpTap.current = true;
                  }}
                  onBlur={() => {
                    held.current.delete("enter");
                    held.current.delete(" ");
                  }}>
                  {control === "left" ? <ArrowLeft /> : control === "right" ? <ArrowRight /> : <ArrowUp />}
                </button>
              ))}
            </div>
            <button type="button" className={styles.flick} disabled={blocked}
              onPointerDown={(event) => press(event, "flick")}
              onClick={(event) => { if (!event.detail) fire(true); }}
              data-cooling={hud.cooldown} aria-label="Ink flick" aria-describedby="ink-help"
              title="Hold for repeated ink flicks (G)">
              <Droplet size={17} /> <span>Ink<small>Unlimited</small></span> <kbd>G</kbd>
            </button>
            <button type="button" className={styles.primary} aria-label="Cast" disabled={blocked}
              aria-describedby="cast-help"
              onClick={() => fire(false)} title={spent ? "Flick ink" : "Cast selected spell (F)"}>
              <Crosshair size={17} />
              <span>Cast<small>{spent ? "Ink flick" : selfCast ? "On self" : "Auto-aim"}</small></span>
              <kbd>F</kbd>
            </button>
            <span id="ink-help" hidden>Free, unlimited shots. Hold Ink or G to keep firing.</span>
            <span id="cast-help" hidden>
              {spent ? "Page spent. Cast now fires a free ink shot."
                : selfCast ? "Boosts your movement and jump. No aiming needed."
                : "Cast and F aim automatically. Click or tap the stage to aim manually."}
            </span>
          </div>
          <div className={styles.book}>
            <button type="button" onClick={() => turn(-1)} aria-label="Previous grimoire page" disabled={blocked || pages.length < 2}>
              <ChevronLeft size={19} /><kbd>Q</kbd>
            </button>
            <GrimoireBar pages={pages} selectedIndex={selected} disabled={blocked}
              onSelect={(index) => {
                const game = runtime.current!;
                selectPage(game, index);
                sync(game);
              }}
            />
            <button type="button" onClick={() => turn(1)} aria-label="Next grimoire page" disabled={blocked || pages.length < 2}>
              <ChevronRight size={19} /><kbd>E</kbd>
            </button>
          </div>
          <article className={styles.detail}>
            <Feather size={16} />
            <strong>{page.element}</strong>
            <span>Power {Math.round(page.expectedPower)}</span>
            <span title={qualityLabel(page.preparedQuality)}>{Math.round(page.preparedQuality * 100)}% quality</span>
            <span>{spent ? "Unlimited ink flicks" : spell?.shortEffect}</span>
          </article>
          <div id="duel-controls" className={styles.guide}>
            <p><kbd>A</kbd> <kbd>D</kbd> Move &nbsp; <kbd>W</kbd> / <kbd>Space</kbd> Jump</p>
            <p>Click to aim &amp; cast &middot; Right-click or hold G for free shots</p>
            <p>Tap to aim &amp; cast &middot; Hold Ink for free shots</p>
          </div>
        </section>
      </div>
    </main>
  );
}

function Health({ name, value, maximum }: { name: string; value: number; maximum: number }) {
  return (
    <div className={styles.vitals}>
      <div><strong>{name}</strong><span>{value}<small> / {maximum}</small></span></div>
      <div role="meter" aria-label={name + " health"} aria-valuenow={value}
        aria-valuemin={0} aria-valuemax={maximum}>
        <div style={{ width: `${value / maximum * 100}%` }} />
      </div>
    </div>
  );
}
