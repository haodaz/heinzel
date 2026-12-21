import { ChecksView } from "@/components/pages/ChecksView";
import type { SearchParamsProps } from "@/lib/feedbackSource";

/** The check log, list → one check run's details (?check=… opens one). */
export default async function ChecksPage({ searchParams }: Readonly<SearchParamsProps>) {
  const check = (await searchParams).check;
  return <ChecksView initialCheck={typeof check === "string" ? check : null} />;
}
