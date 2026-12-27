"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowRight, Eye, EyeOff, RotateCcw, Undo2 } from "lucide-react";
import { sealSize, SpellMark } from "./SpellSealPreview";
import type { DemoSpell } from "@/data/demoSpells";
import { markFrame } from "@/lib/sealLayout";
import { gridSize, inkMask, makeTraceJudge, type TraceMatch } from "@/lib/traceMatch";
import { smoothStroke } from "@/lib/smoothStroke";
import type { TracePoint } from "@/lib/circleQuality";
import css from "./SealStudy.module.css";

type Mark = Exclude<DemoSpell["libraryComponents"][number], { id: "region" }>;
type PenEvent = PointerEvent<HTMLCanvasElement>;
type Stroke = TracePoint[];

function judgeFor(image: HTMLImageElement, mark: Mark) {
  const scratch = document.createElement("canvas");
  scratch.width = scratch.height = gridSize;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("Canvas unavailable");
  const frame = markFrame(mark.id);
  // Same viewBox and 60% page width as the visible vector below.
  const unit = 0.6 * gridSize / 100, inset = gridSize * 0.2;
  const size = frame.size * unit;
  ctx.drawImage(image, inset + frame.x * unit, inset + frame.y * unit, size, size);
  const mask = () => inkMask(ctx.getImageData(0, 0, gridSize, gridSize).data);
  const target = mask();
  if (!target.some(Boolean)) throw Error("Missing reference ink");
  const judge = makeTraceJudge(target);
  return (canvas: HTMLCanvasElement) => {
    ctx.clearRect(0, 0, gridSize, gridSize);
    ctx.drawImage(canvas, 0, 0, gridSize, gridSize);
    return judge(mask());
  };
}

function paint(canvas: HTMLCanvasElement, strokes: Stroke[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, sealSize, sealSize);
  ctx.strokeStyle = "#282141";
  ctx.lineWidth = 11;
  ctx.lineJoin = ctx.lineCap = "round";
  for (const stroke of strokes) {
    const [start, ...rest] = stroke;
    if (!start) continue;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (const p of rest) ctx.lineTo(p.x, p.y);
    if (!rest.length) ctx.lineTo(start.x + 0.01, start.y);
    ctx.stroke();
  }
}

export default function MarkPractice({ mark, onAccept }: { mark: Mark; onAccept: () => void }) {
  const page = useRef<HTMLCanvasElement>(null);
  const ink = useRef<Stroke[]>([]);
  const pen = useRef<{ pointer: number; points: Stroke } | null>(null);
  const frame = useRef(0);
  const judge = useRef<ReturnType<typeof judgeFor> | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [result, setResult] = useState<TraceMatch | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      try {
        judge.current = judgeFor(image, mark);
        setState("ready");
      } catch {
        setState("error");
      }
    };
    image.onerror = () => setState("error");
    image.src = mark.assetPath;
    return () => {
      image.onload = image.onerror = null;
      cancelAnimationFrame(frame.current);
    };
  }, [mark]);

  function refresh() {
    const canvas = page.current!;
    paint(canvas, ink.current);
    setResult(ink.current.length && judge.current ? judge.current(canvas) : null);
  }

  function sample(event: PenEvent) {
    if (pen.current?.pointer !== event.pointerId) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const { points } = pen.current;
    const native = event.nativeEvent;
    for (const e of [...(native.getCoalescedEvents?.() ?? []), native]) {
      const x = (e.clientX - left) / width * sealSize;
      const y = (e.clientY - top) / height * sealSize;
      const last = points.at(-1);
      if (!last || Math.hypot(x - last.x, y - last.y) >= 1) points.push({ x, y });
    }
    if (!frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        if (page.current) paint(page.current, [...ink.current, smoothStroke(points)]);
      });
    }
  }

  function finish(event: PenEvent) {
    if (pen.current?.pointer !== event.pointerId) return;
    if (event.type === "pointerup") {
      sample(event);
      const points = smoothStroke(pen.current.points);
      // A tap can be a useful accent, but a trail of taps isn't a stroke.
      if (points.some((p) => Math.hypot(p.x - points[0].x, p.y - points[0].y) >= 6)) {
        ink.current.push(points);
      }
    }
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    pen.current = null;
    refresh();
  }

  const hint = state === "error" ? "Reference unavailable. Reload to try again."
    : state === "loading" ? "Loading the reference…"
    : !result ? hidden ? "Draw from memory. Show the guide to check your work." : "Follow the gold ink. Lift your pen between strokes."
    : result.acceptable ? "Matched! Place the mark in your seal."
    : result.precision < 0.82 ? "Some ink strayed off the guide. Undo and try again."
    : "Keep going. Trace the uncovered parts in gold.";

  return (
    <>
      <div className={css.surface}>
        <div className={css.compass} aria-hidden="true" />
        {!hidden && <SpellMark id={mark.id} className={css.target} />}
        <canvas ref={page} width={sealSize * 2} height={sealSize * 2}
          aria-label={"Trace " + mark.name + " " + mark.kind}
          aria-describedby="trace-feedback"
          onPointerDown={(e) => {
            if (state !== "ready" || pen.current || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            pen.current = { pointer: e.pointerId, points: [] };
            setResult(null);
            sample(e);
          }}
          onPointerMove={sample} onPointerUp={finish} onLostPointerCapture={finish} onPointerCancel={finish} />
      </div>
      <div className={css.feedback} id="trace-feedback" role="status">
        {result && <b>{Math.round(result.coverage * 100)}% traced</b>} {hint}
      </div>
      <div className={css.actions}>
        <button type="button" title="Undo stroke" aria-label="Undo stroke" disabled={!result}
          onClick={() => { ink.current.pop(); refresh(); }}><Undo2 /></button>
        <button type="button" title="Clear ink" aria-label="Clear ink" disabled={!result}
          onClick={() => { ink.current = []; refresh(); }}><RotateCcw /></button>
        <button type="button" title={hidden ? "Show guide" : "Hide guide"} aria-label={hidden ? "Show guide" : "Hide guide"}
          onClick={() => setHidden(!hidden)}>{hidden ? <Eye /> : <EyeOff />}</button>
        <button type="button" className={css.primary} disabled={!result?.acceptable} onClick={onAccept}>
          Place {mark.kind} <ArrowRight />
        </button>
      </div>
    </>
  );
}
