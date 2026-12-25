"use client";

import { useRef, type PointerEvent } from "react";
import SpellSealPreview, { sealSize, traceRadius } from "@/components/SpellSealPreview";
import type { DemoSpell } from "@/data/demoSpells";
import {
  scoreCircleQuality,
  type CircleQualityResult,
  type TracePoint,
} from "@/lib/circleQuality";

const guide = { x: sealSize / 2, y: sealSize / 2, radius: traceRadius };
type StrokeEvent = PointerEvent<HTMLCanvasElement>;

function point(event: StrokeEvent) {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * sealSize,
    y: ((event.clientY - bounds.top) / bounds.height) * sealSize,
  };
}

function draw(canvas: HTMLCanvasElement, points: readonly TracePoint[]) {
  const context = canvas.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, sealSize, sealSize);
  if (!points.length) return;

  context.strokeStyle = "#28173e";
  context.lineWidth = 9;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);

  // Smooth only the displayed stroke; score the actual movement.
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    context.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  const last = points[points.length - 1];
  context.lineTo(last.x, last.y);
  context.stroke();
}

export default function SpellTraceCanvas({
  spell,
  onQualityChange,
}: {
  spell: DemoSpell;
  onQualityChange: (result: CircleQualityResult | null) => void;
}) {
  const points = useRef<TracePoint[]>([]);
  const active = useRef<number | null>(null);

  function start(event: StrokeEvent) {
    if (active.current !== null || event.button !== 0) return;
    active.current = event.pointerId;
    points.current = [point(event)];
    event.currentTarget.setPointerCapture?.(event.pointerId);
    onQualityChange(null);
    draw(event.currentTarget, points.current);
  }

  function append(event: StrokeEvent) {
    if (active.current !== event.pointerId) return;
    points.current.push(point(event));
    draw(event.currentTarget, points.current);
  }

  function finish(event: StrokeEvent) {
    if (active.current !== event.pointerId) return;
    append(event);
    active.current = null;
    onQualityChange(scoreCircleQuality(points.current, guide));
  }

  function cancel(event: StrokeEvent) {
    if (active.current !== event.pointerId) return;
    active.current = null;
    points.current = [];
    draw(event.currentTarget, []);
    onQualityChange(null);
  }

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[clamp(194px,calc(100svh-485px),360px)] shrink-0 select-none lg:max-w-[clamp(324px,calc(100svh-394px),504px)]">
      <SpellSealPreview spell={spell} tracing className="pointer-events-none absolute inset-0 size-full" />
      <canvas
        width={sealSize}
        height={sealSize}
        aria-label={`Trace the outer ring for ${spell.name}`}
        aria-describedby="trace-feedback"
        onPointerDown={start}
        onPointerMove={append}
        onPointerUp={finish}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        className="absolute inset-0 size-full cursor-crosshair touch-none"
      />
    </div>
  );
}
