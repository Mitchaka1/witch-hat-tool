import DrawingIdentifier from "@/components/DrawingIdentifier";

export const metadata = {
  title: "Drawing Workshop | Spell Forge",
  description: "Trace a symbol, compare hand-drawn marks, or compose a spell from scratch.",
};

export default async function DrawPage({
  searchParams,
}: {
  searchParams: Promise<{ symbol?: string | string[] }>;
}) {
  const { symbol } = await searchParams;
  const practice = typeof symbol === "string" ? symbol : undefined;
  return <DrawingIdentifier key={practice} initialPractice={practice} />;
}
