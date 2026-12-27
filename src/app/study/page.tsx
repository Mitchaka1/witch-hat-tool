import SealStudy from "@/components/SealStudy";
import { demoSpellById } from "@/data/demoSpells";

export const metadata = {
  title: "Seal Lessons | Spell Forge",
  description: "Learn the drawing logic of Witch Hat Atelier. Trace a sigil, shape it with signs and close a spell ring.",
};

export default async function StudyPage({
  searchParams,
}: {
  searchParams: Promise<{ spell?: string | string[] }>;
}) {
  const { spell } = await searchParams;
  const lesson = demoSpellById.get(typeof spell === "string" ? spell : "") ?? demoSpellById.get("watershot")!;
  return <SealStudy key={lesson.id} spell={lesson} />;
}
