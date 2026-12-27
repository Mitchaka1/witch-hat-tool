import type { DemoSpell } from "@/data/demoSpells";

type Component = DemoSpell["libraryComponents"][number];
export type DrawnMark = Exclude<Component["id"], "region">;
type Sign = Extract<Component, { kind: "sign" }>["id"];

// Ink center and longest ink dimension measured on a 480-unit rendering
// of each square trace. Leave a little clearance for antialiased edges.
const inkBounds: Record<DrawnMark, [number, number, number]> = {
  fire: [242, 259, 280],
  water: [240, 240, 357],
  wind: [240, 240, 422],
  wind_underfoot: [240, 240, 358],
  earth: [240, 241, 390],
  light: [240, 240, 346],
  column: [239, 240, 205],
  levitation: [250, 225, 189],
  convergence: [240, 266, 226],
  crush: [240, 241, 302],
};

export function markFrame(id: DrawnMark) {
  const [cx, cy, span] = inkBounds[id];
  const scale = 96 / span;
  return { x: 50 - cx * scale, y: 50 - cy * scale, size: 480 * scale };
}

type Placement = {
  id: Exclude<Sign, "region">;
  angle: number;
  turn: number;
  radius: number;
  width: number;
  height: number;
};

type Layout = {
  coreY: number;
  signs: Placement[];
};

// Angles start at north, clockwise. Column's stem and Levitation's
// arrow point up in the files, so turn them inward for ordinary use.
function ring(id: Placement["id"], angles: number[], outward = false): Placement[] {
  const turn = !outward && (id === "column" || id === "levitation") ? 180 : 0;
  const size = id === "crush" ? 88 : 74;
  return angles.map((angle) => ({ id, angle, turn, radius: 141, width: size, height: size }));
}

const axes = [0, 90, 180, 270];
const diagonals = [45, 135, 225, 315];
const sixths = [0, 60, 120, 180, 240, 300];

export const sealLayouts: Record<DemoSpell["id"], Layout> = {
  flame_shot: {
    coreY: 82,
    signs: [{ id: "column", angle: 0, turn: 180, radius: 94, width: 102, height: 156 }],
  },
  watershot: { coreY: 0, signs: ring("column", axes) },
  rising_platform: {
    coreY: 0,
    signs: [...ring("levitation", [90, 270]), ...ring("column", [0, 180], true)],
  },
  wind_wall: {
    coreY: 0,
    signs: [...ring("column", [-48, 0, 48], true), ...ring("convergence", [132, 180, 228])],
  },
  sand_cage: {
    coreY: 0,
    signs: [
      ...ring("column", [0, 180]),
      ...ring("column", [60, 240], true),
      ...ring("crush", [120, 300]),
    ],
  },
  sylph_shoes: {
    coreY: 0,
    signs: [...ring("levitation", axes), ...ring("convergence", diagonals)],
  },
  light_beam: { coreY: 0, signs: ring("column", sixths) },
  pyreball: { coreY: 0, signs: ring("levitation", sixths) },
};
