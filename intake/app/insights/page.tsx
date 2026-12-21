import { InsightsView } from "@/components/pages/InsightsView";
import type { SearchParamsProps } from "@/lib/feedbackSource";

/** The analysis page: insight briefs and themes as cards, list → detail (?item=… opens one). */
export default async function InsightsPage({ searchParams }: Readonly<SearchParamsProps>) {
  const item = (await searchParams).item;
  return <InsightsView initialItem={typeof item === "string" ? item : null} />;
}
