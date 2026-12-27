import type { DemoSpell } from "@/data/demoSpells";

// Separate keys let two open tabs finish different lessons without overwriting each other.
export const stampPrefix = "spell-forge:lesson:v1:";
type LessonId = DemoSpell["id"];
const session = new Set<LessonId>();

export function recordLesson(id: LessonId) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(stampPrefix + id, "1");
  } catch {
    session.add(id);
  }
}

export function hasStamp(id: LessonId) {
  if (typeof window === "undefined") return false;
  try {
    return session.has(id) || window.localStorage.getItem(stampPrefix + id) === "1";
  } catch {
    return session.has(id);
  }
}
