import type { DemoSpell } from "@/data/demoSpells";
import { qualityLabel } from "./circleQuality";

// A bookmark is an unfinished page, separate from the permanent journal stamp.
export type LessonBookmark = { step: number; ring?: number | "assisted" };
const prefix = "spell-forge:lesson-bookmark:v1:";

export function readLessonBookmark(id: DemoSpell["id"], markCount: number): LessonBookmark | null {
  try {
    const raw = window.localStorage.getItem(prefix + id);
    if (!raw) return null;
    const { step, ring } = JSON.parse(raw);
    if (!Number.isInteger(step) || step < 1 || step > markCount) return null;
    if (step === markCount && (ring === "assisted" ||
      (typeof ring === "number" && ring <= 1 && qualityLabel(ring) !== "Unstable"))) {
      return { step, ring };
    }
    return { step };
  } catch {
    return null;
  }
}

export function saveLessonBookmark(id: DemoSpell["id"], bookmark: LessonBookmark | null) {
  try {
    if (bookmark) window.localStorage.setItem(prefix + id, JSON.stringify(bookmark));
    else window.localStorage.removeItem(prefix + id);
  } catch {
    // Practice still works when the browser blocks local storage.
  }
}
