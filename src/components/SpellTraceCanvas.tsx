"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import SpellSealPreview, { sealSize, traceRadius } from "@/components/SpellSealPreview";
import type { DemoSpell } from "@/data/demoSpells";
import {
  scoreCircleQuality,
  type CircleQualityResult,
  type TracePoint,
} from "@/lib/circleQuality";

const guide = { x: sealSize / 2, y: sealSize / 2, radius: traceRadius };
type StrokeEvent = PointerEvent<HTMLCanvasElement>;

function collect(event: StrokeEvent, points: TracePoint[]) {
  const bounds = event.currentTarget.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  function add({ clientX, clientY }: MouseEvent) {
    const x = ((clientX - bounds.left) / bounds.width) * sealSize;
    const y = ((clientY - bounds.top) / bounds.height) * sealSize;
    const last = points[points.length - 1];
    if (!last || x !== last.x || y !== last.y) points.push({ x, y });
  }
  const native = event.nativeEvent;
  for (const sample of native.getCoalescedEvents?.() ?? []) add(sample);
  // Some browsers include the dispatched point in the batch, others omit it.
  add(native);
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

  // Ignore sub-stroke-width jitter only in the ink, never in the score.
  let a = points[0];
  for (let i = 1; i < points.length; i++) {
    const b = points[i];
    if (Math.hypot(b.x - a.x, b.y - a.y) < 6) continue;
    context.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
    a = b;
  }
  const last = points[points.length - 1];
  context.lineTo(last.x, last.y);
  context.stroke();
}

export default function SpellTraceCanvas({
  spell,
  onQualityChange,
  locked = false,
  className = "max-w-[clamp(194px,calc(100svh-485px),360px)] lg:max-w-[clamp(324px,calc(100svh-394px),504px)]",
}: {
  spell: DemoSpell;
  locked?: boolean;
  onQualityChange: (result: CircleQualityResult | null) => void;
  className?: string;
}) {
  const points = useRef<TracePoint[]>([]);
  const active = useRef<number | null>(null);
  const frame = useRef<number | null>(null);

  function stopFrame() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }

  useEffect(() => stopFrame, []);

  function start(event: StrokeEvent) {
    if (locked || active.current !== null || event.button !== 0) return;
    points.current = [];
    collect(event, points.current);
    if (!points.current.length) return;
    active.current = event.pointerId;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    onQualityChange(null);
    draw(event.currentTarget, points.current);
  }

  function append(event: StrokeEvent) {
    if (locked || active.current !== event.pointerId) return;
    collect(event, points.current);
    if (frame.current !== null) return;
    const canvas = event.currentTarget;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      draw(canvas, points.current);
    });
  }

  function finish(event: StrokeEvent) {
    if (active.current !== event.pointerId) return;
    stopFrame();
    active.current = null;
    if (locked) return;
    collect(event, points.current);
    draw(event.currentTarget, points.current);
    onQualityChange(scoreCircleQuality(points.current, guide));
  }

  function cancel(event: StrokeEvent) {
    if (active.current !== event.pointerId) return;
    stopFrame();
    active.current = null;
    if (locked) return;
    points.current = [];
    draw(event.currentTarget, []);
    onQualityChange(null);
  }

  return (
    <div className={`relative mx-auto aspect-square w-full shrink-0 select-none ${className}`}>
      <SpellSealPreview spell={spell} tracing={!locked} className="pointer-events-none absolute inset-0 size-full" />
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
        aria-disabled={locked}
        className={`absolute inset-0 size-full ${locked ? "pointer-events-none" : "cursor-crosshair touch-none"}`}
      />
    </div>
  );
}
