"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowRight, Eraser, Eye, EyeOff, RotateCcw, Sparkle, Undo2 } from "lucide-react";
import { sealSize, SpellMark } from "./SpellSealPreview";
import type { DemoSpell } from "@/data/demoSpells";
import { markFrame } from "@/lib/sealLayout";
import { gridSize, inkMask, makeTraceJudge, type TraceMatch } from "@/lib/traceMatch";
import { smoothStroke } from "@/lib/smoothStroke";
import type { TracePoint } from "@/lib/circleQuality";
import css from "./SealStudy.module.css";

type Mark = Exclude<DemoSpell["libraryComponents"][number], { id: "region" }>;
type PenEvent = PointerEvent<HTMLCanvasElement>;
type Stroke = { points: TracePoint[]; precision: number };
type Evaluation = TraceMatch & { stray?: Stroke };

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

function paint(canvas: HTMLCanvasElement, strokes: Pick<Stroke, "points">[], stray?: Stroke) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, sealSize, sealSize);
  ctx.strokeStyle = "#282141";
  ctx.lineWidth = 11;
  ctx.lineJoin = ctx.lineCap = "round";
  for (const stroke of strokes) {
    const [start, ...rest] = stroke.points;
    if (!start) continue;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (const p of rest) ctx.lineTo(p.x, p.y);
    if (!rest.length) ctx.lineTo(start.x + 0.01, start.y);
    ctx.stroke();
    if (stroke === stray) {
      ctx.save();
      ctx.strokeStyle = "#a63421";
      ctx.stroke();
      ctx.setLineDash([11, 10]);
      ctx.strokeStyle = "#fffaf0";
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();
    }
  }
}

export default function MarkPractice({ mark, onAccept }: { mark: Mark; onAccept: () => void }) {
  const page = useRef<HTMLCanvasElement>(null);
  const ink = useRef<Stroke[]>([]);
  const pen = useRef<{ pointer: number; points: TracePoint[] } | null>(null);
  const frame = useRef(0);
  const judge = useRef<ReturnType<typeof judgeFor> | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [result, setResult] = useState<Evaluation | null>(null);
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

  function refresh(points?: TracePoint[]) {
    const canvas = page.current!;
    const judgeInk = judge.current;
    if (!judgeInk) return;
    // Score each stroke once in isolation so a later good stroke can be kept.
    if (points) {
      paint(canvas, [{ points }]);
      ink.current.push({ points, precision: judgeInk(canvas).precision });
    }
    paint(canvas, ink.current);
    if (!ink.current.length) {
      setResult(null);
      return;
    }
    const match = judgeInk(canvas);
    const worst = ink.current.reduce((a, b) => a.precision < b.precision ? a : b);
    const stray = !match.acceptable && worst.precision < 0.82 ? worst : undefined;
    // The striped overlay is only for display and never contributes to scoring.
    if (stray) paint(canvas, ink.current, stray);
    setResult({ ...match, stray });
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
        if (page.current) paint(page.current, [...ink.current, { points: smoothStroke(points) }]);
      });
    }
  }

  function finish(event: PenEvent) {
    if (pen.current?.pointer !== event.pointerId) return;
    let stroke: TracePoint[] | undefined;
    if (event.type === "pointerup") {
      sample(event);
      const points = smoothStroke(pen.current.points);
      // A tap can be a useful accent, but a trail of taps isn't a stroke.
      if (points.some((p) => Math.hypot(p.x - points[0].x, p.y - points[0].y) >= 6)) {
        stroke = points;
      }
    }
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    pen.current = null;
    refresh(stroke);
  }

  const hint = state === "error" ? "Guide unavailable. Use Assist to place this mark."
    : state === "loading" ? "Loading the reference…"
    : !result ? hidden ? "Draw from memory. Show the guide to check your work." : "Follow the gold ink. Lift your pen between strokes."
    : result.acceptable ? "Matched! Place the mark in your seal."
    : result.precision < 0.82 ? "Keep ink on the guide for 82% accuracy."
    : hidden ? "Show the guide to find gaps." : "Trace more gold for 83% coverage.";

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
        {result && <b className={result.acceptable ? css.success : undefined}>
          {result.acceptable && <Sparkle aria-hidden />}
          Coverage {Math.floor(result.coverage * 100)}% · Accuracy {Math.floor(result.precision * 100)}%
        </b>}
        <span>{hint}</span>
      </div>
      <div className={css.assistance}>
        {result?.stray && (
          <button type="button" onClick={() => {
            ink.current = ink.current.filter((stroke) => stroke !== result.stray);
            refresh();
          }}><Eraser /> Remove striped stroke</button>
        )}
        <button type="button" onClick={onAccept} disabled={!!result?.acceptable}>
          <Sparkle /> Assist: place {mark.name}
        </button>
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
