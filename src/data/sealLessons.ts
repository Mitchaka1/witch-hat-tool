import type { DemoSpell } from "./demoSpells";

export const lessons = {
  watershot: {
    episode: 2,
    story: "Coco’s first stream drenches Agott. Agott spots the cause: one Column is longer than its neighbors. A difference in length becomes a change of direction.",
    compare: "rising_platform",
  },
  rising_platform: {
    story: "Richeh’s former teacher used a surge of water to travel through the Dadah Range. Compare this with Watershot: the same Water sigil can lift something instead of pushing it away.",
    compare: "watershot",
  },
  flame_shot: {
    story: "Coco’s flame draws danger away from people before she knows why. Notice how far the Fire sigil sits from the center. That leaves room for an unusually long Column.",
    compare: "pyreball",
  },
  pyreball: {
    episode: 1,
    story: "Qifrey uses a floating flame as a campfire. In a later lesson, Coco learns how hard it is to keep that flame above the paper. Compare these Levitation marks with Flame Shot’s single Column.",
    compare: "flame_shot",
  },
  light_beam: {
    episode: 6,
    story: "The wiki calls this Light Beacon. Agott practices drawing it without looking. Like Watershot, it uses Columns, but the Light sigil changes what rises from the page.",
    compare: "watershot",
  },
  sylph_shoes: {
    episode: 3,
    story: "Agott lends Coco a pair of flying shoes for her test. The soles carry two halves of the drawing. Bringing them together completes the seal, so the shoes themselves act as a switch.",
    compare: "wind_wall",
  },
  wind_wall: {
    story: "Tetia uses a wall of moving air to hold someone in place before raising Sand Cage. The wiki calls it Wall of Wind. In the story the barrier curves around its target.",
    compare: "sand_cage",
  },
  sand_cage: {
    story: "Tetia builds panels of sand from broken stone. The wiki’s sign index labels Crush as inverted, but the spell entry shows inverted Columns. We follow the spell entry here.",
    compare: "wind_wall",
  },
} satisfies Record<DemoSpell["id"], { episode?: number; story: string; compare: DemoSpell["id"] }>;
