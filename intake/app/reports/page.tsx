import { ReportsView } from "@/components/pages/ReportsView";
import type { SearchParamsProps } from "@/lib/feedbackSource";

/** The morning reports by night, list → full report (?run=… opens one). */
export default async function ReportsPage({ searchParams }: Readonly<SearchParamsProps>) {
  const run = (await searchParams).run;
  return <ReportsView initialRun={typeof run === "string" ? run : null} />;
}
