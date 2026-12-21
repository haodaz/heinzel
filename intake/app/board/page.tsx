import { BoardView } from "@/components/pages/BoardView";
import type { SearchParamsProps } from "@/lib/feedbackSource";

/** The project board, a full page (?card=HZ-0007 opens a card's detail). */
export default async function BoardPage({ searchParams }: Readonly<SearchParamsProps>) {
  const card = (await searchParams).card;
  return <BoardView initialCard={typeof card === "string" ? card : null} />;
}
