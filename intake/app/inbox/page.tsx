import { InboxView } from "@/components/InboxView";
import { parseView } from "@/lib/dashboard";
import { FEEDBACK_SOURCE_PARAM, parseFeedbackSource, type SearchParamsProps } from "@/lib/feedbackSource";

export default async function InboxPage({ searchParams }: Readonly<SearchParamsProps>) {
  const params = await searchParams;
  const source = parseFeedbackSource(params[FEEDBACK_SOURCE_PARAM]);
  return <InboxView source={source} initialView={parseView(params.view)} editMode={params.edit === "1"} />;
}
