import { InboxView } from "@/components/InboxView";
import { FEEDBACK_SOURCE_PARAM, parseFeedbackSource, type SearchParamsProps } from "@/lib/feedbackSource";

export default async function InboxPage({ searchParams }: Readonly<SearchParamsProps>) {
  const source = parseFeedbackSource((await searchParams)[FEEDBACK_SOURCE_PARAM]);
  return (
    <main className="app-main">
      <InboxView source={source} />
    </main>
  );
}
